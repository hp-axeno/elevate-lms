import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { byType, pick, sendEmail, sendFcm, sendSms, sendWhatsApp, type ConnectorCtx, type EventPayload } from './registry';
import { DEFAULT_TEMPLATES, render, toE164, type Channel, type Vars } from '../notifications/templates';

type Conn = { id: string; org_id: string; type: string; name: string; config: Record<string, any>; events: string[] };

export async function loadCtx(db: SupabaseClient, c: Conn): Promise<ConnectorCtx> {
  const [{ data: s }, { data: o }] = await Promise.all([
    db.from('connector_secrets').select('secrets').eq('connector_id', c.id).maybeSingle(),
    db.from('organizations').select('name').eq('id', c.org_id).single(),
  ]);
  return { config: c.config ?? {}, secrets: (s?.secrets as Record<string, unknown>) ?? {}, orgName: o?.name ?? 'Elevate' };
}

async function record(db: SupabaseClient, c: Conn, event: string, status: 'success' | 'error' | 'skipped', started: number, detail: unknown) {
  await db.from('connector_runs').insert({ org_id: c.org_id, connector_id: c.id, event, status, duration_ms: Date.now() - started, detail });
  await db.from('connectors').update({ last_status: status === 'error' ? `error: ${String((detail as { error?: string })?.error ?? '').slice(0, 120)}` : 'ok', last_run_at: new Date().toISOString() }).eq('id', c.id);
}

/** Domain events → subscribed connectors (webhook, Slack, Teams, xAPI). Retries up to 5 times. */
export async function processOutbox(db: SupabaseClient, limit = 100) {
  const { data: events } = await db.from('event_outbox').select('*').eq('status', 'pending').order('id').limit(limit);
  let sent = 0;
  for (const ev of events ?? []) {
    const { data: conns } = await db.from('connectors').select('*').eq('org_id', ev.org_id).eq('is_enabled', true).contains('events', [ev.event]);
    const errors: string[] = [];
    for (const c of (conns ?? []) as Conn[]) {
      const def = byType(c.type); if (!def?.dispatch) continue;
      const t = Date.now();
      try {
        const ctx = await loadCtx(db, c);
        const r = await def.dispatch(ctx, { event: ev.event, payload: ev.payload, occurred_at: ev.created_at, org: ctx.orgName } as EventPayload);
        await record(db, c, ev.event, 'success', t, { result: r }); sent++;
      } catch (e) { errors.push(`${c.name}: ${(e as Error).message}`); await record(db, c, ev.event, 'error', t, { error: (e as Error).message }); }
    }
    const attempts = ev.attempts + 1;
    await db.from('event_outbox').update({ status: errors.length ? (attempts >= 5 ? 'error' : 'pending') : 'done', attempts, last_error: errors.join('; ') || null, processed_at: new Date().toISOString() }).eq('id', ev.id);
  }
  return sent;
}

function inQuietHours(settings: { quiet_hours?: { start: string; end: string } } | null) {
  const q = settings?.quiet_hours; if (!q?.start || !q?.end) return false;
  const now = new Date().toLocaleTimeString('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hour12: false });
  return q.start < q.end ? now >= q.start && now < q.end : now >= q.start || now < q.end;
}

const emailHtml = (brand: { product_name: string; colors?: Record<string, string> }, title: string, body: string, link: string | null, site: string) => `
<div style="font-family:Helvetica,Arial,sans-serif;background:#F7F5F2;padding:32px 0"><table role="presentation" width="100%"><tr><td align="center">
<table role="presentation" width="560" style="background:#fff;border:1px solid #DDD7CE"><tr><td style="background:${brand.colors?.primary ?? '#1E1E1E'};color:#fff;padding:18px 28px;letter-spacing:.18em;font-size:12px;text-transform:uppercase">${brand.product_name}</td></tr>
<tr><td style="padding:28px"><h1 style="font-weight:300;font-size:22px;margin:0 0 12px;color:#1E1E1E">${title.replace(/</g, '&lt;')}</h1><p style="color:#5E5E5E;font-size:15px;line-height:1.6;margin:0 0 24px">${body.replace(/</g, '&lt;')}</p>
${link ? `<a href="${site}${link}" style="background:${brand.colors?.accent ?? '#27455C'};color:#fff;text-decoration:none;padding:12px 22px;display:inline-block;font-size:14px">Open</a>` : ''}</td></tr>
<tr><td style="padding:16px 28px;color:#9a948c;font-size:11px;border-top:1px solid #eee">You receive this because you are enrolled on ${brand.product_name}. Manage notification preferences in your profile.</td></tr></table></td></tr></table></div>`;

type Tpl = { kind: string; channel: Channel; published_subject: string | null; published_body: string | null; published_provider_template: string | null; language: string };
type OrgInfo = { email?: Conn; push?: Conn; sms?: Conn; whatsapp?: Conn; brand: { product_name: string; colors?: Record<string, string> }; settings: Record<string, any> | null; orgName: string; templates: Tpl[] };
type N = { id: string; org_id: string; user_id: string; kind: string; title: string; body: string; link: string | null; is_mandatory?: boolean; profiles: { email: string; full_name: string; phone: string | null; whatsapp_opt_in: boolean } | null };

/** Admin-authored plain-text email body: escaped, line breaks kept, URLs linked, wrapped in the branded layout. */
export const templatedEmailHtml = (brand: { product_name: string; colors?: Record<string, string> }, subject: string, text: string) =>
  emailHtml(brand, subject, '', null, '').replace('<p style="color:#5E5E5E;font-size:15px;line-height:1.6;margin:0 0 24px"></p>',
    `<div style="color:#3a3a3a;font-size:15px;line-height:1.6;white-space:pre-line">${esc(text).replace(/(https?:\/\/[^\s<]+)/g, (u) => `<a href="${u}" style="color:${brand.colors?.accent ?? '#27455C'}">${u}</a>`)}</div>`);
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
/** Values in the order the template uses them: sent as {{1}}, {{2}}… to providers that need approved templates. */
const orderedParams = (tpl: string, vars: Vars) => [...tpl.matchAll(/\{\{\s*([a-z_]+)\s*\}\}/gi)].map((m) => (vars as Record<string, string>)[m[1]!.toLowerCase()] ?? '');

/** Deliver pending email, push, SMS and WhatsApp notifications through the tenant's connectors, using its templates. */
export async function processNotifications(db: SupabaseClient, limit = 200) {
  const site = (process.env.NEXT_PUBLIC_SITE_URL ?? '').replace(/\/$/, '');
  const stats = { email: 0, push: 0, sms: 0, whatsapp: 0, skipped: 0, failed: 0 };
  const orgCache = new Map<string, OrgInfo>();
  const orgInfo = async (org: string) => {
    if (!orgCache.has(org)) {
      const [{ data: conns }, { data: b }, { data: o }, { data: t }] = await Promise.all([
        db.from('connectors').select('*').eq('org_id', org).eq('is_enabled', true).in('type', ['resend_email', 'smtp_email', 'sendgrid_email', 'fcm_push', 'twilio_sms', 'msg91_sms', 'meta_whatsapp', 'twilio_whatsapp']),
        db.from('org_branding').select('product_name,colors').eq('org_id', org).maybeSingle(), db.from('organizations').select('name,settings').eq('id', org).single(),
        db.from('notification_templates').select('kind,channel,published_subject,published_body,published_provider_template,language').eq('org_id', org).eq('is_enabled', true).not('published_body', 'is', null),
      ]);
      const list = (conns ?? []) as Conn[];
      orgCache.set(org, { email: list.find((c) => c.type.endsWith('_email')), push: list.find((c) => c.type === 'fcm_push'), sms: list.find((c) => c.type.endsWith('_sms')),
        whatsapp: list.find((c) => c.type.endsWith('_whatsapp')), brand: { product_name: b?.product_name ?? 'Elevate', colors: b?.colors as Record<string, string> },
        settings: o?.settings ?? null, orgName: o?.name ?? '', templates: (t ?? []) as Tpl[] });
    }
    return orgCache.get(org)!;
  };
  const varsFor = (n: N, info: OrgInfo): Vars => ({
    first_name: (n.profiles?.full_name ?? '').split(' ')[0] ?? '', full_name: n.profiles?.full_name ?? '', title: n.title, message: n.body,
    link: n.link ? (n.link.startsWith('http') ? n.link : site + n.link) : site + '/home', org_name: info.orgName, product_name: info.brand.product_name,
    date: new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }),
  });
  const tplFor = (info: OrgInfo, kind: string, ch: Channel) => info.templates.find((t) => t.kind === kind && t.channel === ch);
  const sel = 'id,org_id,user_id,kind,title,body,link,is_mandatory,profiles(email,full_name,phone,whatsapp_opt_in)';
  const mark = (id: string, col: string, v: string) => db.from('notifications').update({ [col]: v }).eq('id', id);

  // ---- email
  const { data: emails } = await db.from('notifications').select(sel).eq('email_status', 'pending').order('created_at').limit(limit);
  for (const n of (emails ?? []) as unknown as N[]) {
    const info = await orgInfo(n.org_id);
    if (!info.email || !n.profiles?.email) { await mark(n.id, 'email_status', 'skipped'); stats.skipped++; continue; }
    try {
      const v = varsFor(n, info); const t = tplFor(info, n.kind, 'email');
      const subject = t ? render(t.published_subject || DEFAULT_TEMPLATES.email.subject, v) : n.title;
      const html = t ? templatedEmailHtml(info.brand, subject, render(t.published_body!, v)) : emailHtml(info.brand, n.title, n.body, n.link, site);
      await sendEmail(info.email.type, await loadCtx(db, info.email), n.profiles.email, subject, html);
      await mark(n.id, 'email_status', 'sent'); stats.email++;
    } catch (e) { await mark(n.id, 'email_status', 'failed'); stats.failed++; console.error('[email]', (e as Error).message); }
  }
  // ---- push
  const { data: pushes } = await db.from('notifications').select(sel).eq('push_status', 'pending').order('created_at').limit(limit);
  for (const n of (pushes ?? []) as unknown as N[]) {
    const info = await orgInfo(n.org_id);
    if (!info.push) { await mark(n.id, 'push_status', 'skipped'); stats.skipped++; continue; }
    if (!n.is_mandatory && inQuietHours(info.settings)) continue; // NT-5: hold until quiet hours end
    const { data: tokens } = await db.from('push_tokens').select('token').eq('user_id', n.user_id);
    if (!tokens?.length) { await mark(n.id, 'push_status', 'skipped'); stats.skipped++; continue; }
    try {
      const ctx = await loadCtx(db, info.push); const v = varsFor(n, info); const t = tplFor(info, n.kind, 'push');
      const msg = t ? { title: render(t.published_subject || '{{title}}', v), body: render(t.published_body!, v), link: n.link } : n;
      for (const tk of tokens) { const r = await sendFcm(ctx, tk.token, msg); if (r === 'invalid_token') await db.from('push_tokens').delete().eq('token', tk.token); }
      await mark(n.id, 'push_status', 'sent'); stats.push++;
    } catch (e) { await mark(n.id, 'push_status', 'failed'); stats.failed++; console.error('[push]', (e as Error).message); }
  }
  // ---- SMS
  const { data: sms } = await db.from('notifications').select(sel).eq('sms_status', 'pending').order('created_at').limit(limit);
  for (const n of (sms ?? []) as unknown as N[]) {
    const info = await orgInfo(n.org_id); const to = toE164(n.profiles?.phone);
    if (!info.sms || !to) { await mark(n.id, 'sms_status', 'skipped'); stats.skipped++; continue; }
    if (!n.is_mandatory && inQuietHours(info.settings)) continue;
    try {
      const v = varsFor(n, info); const body = tplFor(info, n.kind, 'sms')?.published_body || DEFAULT_TEMPLATES.sms.body;
      await sendSms(info.sms.type, await loadCtx(db, info.sms), to, render(body, v), orderedParams(body, v));
      await mark(n.id, 'sms_status', 'sent'); stats.sms++;
    } catch (e) { await mark(n.id, 'sms_status', 'failed'); stats.failed++; console.error('[sms]', (e as Error).message); }
  }
  // ---- WhatsApp (only to people who opted in)
  const { data: wa } = await db.from('notifications').select(sel).eq('whatsapp_status', 'pending').order('created_at').limit(limit);
  for (const n of (wa ?? []) as unknown as N[]) {
    const info = await orgInfo(n.org_id); const to = toE164(n.profiles?.phone);
    if (!info.whatsapp || !to || !n.profiles?.whatsapp_opt_in) { await mark(n.id, 'whatsapp_status', 'skipped'); stats.skipped++; continue; }
    if (!n.is_mandatory && inQuietHours(info.settings)) continue;
    try {
      const v = varsFor(n, info); const t = tplFor(info, n.kind, 'whatsapp'); const body = t?.published_body || DEFAULT_TEMPLATES.whatsapp.body;
      await sendWhatsApp(info.whatsapp.type, await loadCtx(db, info.whatsapp), to, render(body, v), t?.published_provider_template ?? null, orderedParams(body, v), t?.language ?? 'en');
      await mark(n.id, 'whatsapp_status', 'sent'); stats.whatsapp++;
    } catch (e) { await mark(n.id, 'whatsapp_status', 'failed'); stats.failed++; console.error('[whatsapp]', (e as Error).message); }
  }
  return stats;
}

/** HRIS pull: create/update/deactivate users and manager links from a JSON API. */
export async function runUserSync(db: SupabaseClient, connectorId: string) {
  const { data: c } = await db.from('connectors').select('*').eq('id', connectorId).single();
  if (!c || c.type !== 'rest_user_sync') throw new Error('Not a user-sync connector');
  const ctx = await loadCtx(db, c as Conn); const cfg = ctx.config; const t = Date.now();
  const r = await fetch(cfg.url, { headers: ctx.secrets.auth_header ? { authorization: ctx.secrets.auth_header } : {}, signal: AbortSignal.timeout(30000) });
  if (!r.ok) throw new Error(`HRIS responded ${r.status}`);
  const list = pick(await r.json(), cfg.list_path) as Record<string, unknown>[];
  if (!Array.isArray(list)) throw new Error('List path did not resolve to an array');
  const { importUsers } = await import('../users/import');
  const rows = list.map((e) => ({ email: String(pick(e, cfg.map_email) ?? ''), full_name: String(pick(e, cfg.map_name) ?? ''), job_title: String(pick(e, cfg.map_title) ?? ''),
    unit_code: String(pick(e, cfg.map_unit) ?? ''), manager_email: String(pick(e, cfg.map_manager) ?? ''), active: cfg.map_active ? String(pick(e, cfg.map_active)) !== 'false' : true, roles: '' }));
  const result = await importUsers(db, c.org_id, rows, { actor: null, deactivateMissing: false });
  await record(db, c as Conn, 'user.sync', result.errors.length ? 'error' : 'success', t, { created: result.created, updated: result.updated, deactivated: result.deactivated, errors: result.errors.slice(0, 20) });
  return result;
}
