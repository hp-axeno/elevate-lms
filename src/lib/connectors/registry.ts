// Connector catalogue. Each connector declares its config (non-secret) and secret fields,
// the domain events it can receive, a test() and a dispatch(). Secrets never reach the browser.
import crypto from 'node:crypto';
import { GEMINI_BASE, GEMINI_DEFAULT_MODEL, geminiModelPath } from '../ai/generate';

export type FieldDef = { key: string; label: string; type?: 'text' | 'url' | 'number' | 'select' | 'textarea' | 'email'; options?: string[]; required?: boolean; placeholder?: string; help?: string };
export type ConnectorCtx = { config: Record<string, any>; secrets: Record<string, any>; orgName: string };
export type EventPayload = { event: string; payload: Record<string, any>; occurred_at: string; org: string };
export type Def = {
  type: string; name: string; category: 'Messaging' | 'Email' | 'SMS' | 'WhatsApp' | 'AI' | 'Learning records' | 'Identity & HR' | 'Push' | 'Automation';
  description: string; config: FieldDef[]; secrets: FieldDef[]; events: string[]; inbound?: boolean;
  test: (c: ConnectorCtx) => Promise<string>;
  dispatch?: (c: ConnectorCtx, e: EventPayload) => Promise<string>;
};

export const EVENTS = ['attempt.completed', 'enrollment.completed', 'module.published', 'certification.issued', 'user.created', 'competition.ended'] as const;
export const EVENT_LABELS: Record<string, string> = {
  'attempt.completed': 'Quiz attempt finished', 'enrollment.completed': 'Module / catalogue / path completed', 'module.published': 'Module published',
  'certification.issued': 'Certificate issued', 'user.created': 'User created', 'competition.ended': 'Competition ended',
};

async function http(url: string, init: RequestInit, okText = 'OK') {
  const r = await fetch(url, { ...init, signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new Error(`${r.status} ${r.statusText}: ${(await r.text()).slice(0, 200)}`);
  return okText;
}
const safeUrl = (u: string) => {
  const url = new URL(u);
  if (url.protocol !== 'https:') throw new Error('Only https:// endpoints are allowed');
  if (/^(localhost|127\.|10\.|192\.168\.|169\.254\.|0\.)/.test(url.hostname) || /^172\.(1[6-9]|2\d|3[01])\./.test(url.hostname)) throw new Error('Private network addresses are not allowed');
  return url.toString();
};
export function describeEvent(e: EventPayload): string {
  const p = e.payload;
  switch (e.event) {
    case 'attempt.completed': return `${p.user_email} ${p.success === 'passed' ? 'passed' : 'did not pass'} "${p.module_title}" (${Math.round(Number(p.score_scaled ?? 0) * 100)}%)`;
    case 'enrollment.completed': return `${p.user_email} completed a ${p.item_type}`;
    case 'module.published': return `New module published: "${p.title}"`;
    case 'certification.issued': return `${p.user_email} earned the certificate "${p.certification}"`;
    case 'user.created': return `New learner: ${p.full_name} (${p.email})`;
    case 'competition.ended': return `Competition "${p.name}" has ended`;
    default: return e.event;
  }
}

// ---- FCM HTTP v1 (service-account JWT → OAuth token)
const tokenCache = new Map<string, { token: string; exp: number }>();
async function fcmAccessToken(sa: { client_email: string; private_key: string }) {
  const cached = tokenCache.get(sa.client_email);
  if (cached && cached.exp > Date.now() + 60000) return cached.token;
  const now = Math.floor(Date.now() / 1000);
  const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const unsigned = `${b64({ alg: 'RS256', typ: 'JWT' })}.${b64({ iss: sa.client_email, scope: 'https://www.googleapis.com/auth/firebase.messaging', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 })}`;
  const sig = crypto.createSign('RSA-SHA256').update(unsigned).sign(sa.private_key, 'base64url');
  const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${unsigned}.${sig}` }) });
  if (!r.ok) throw new Error(`FCM auth failed: ${r.status}`);
  const j = await r.json(); tokenCache.set(sa.client_email, { token: j.access_token, exp: Date.now() + j.expires_in * 1000 }); return j.access_token as string;
}
export async function sendFcm(ctx: ConnectorCtx, token: string, n: { title: string; body: string; link?: string | null }) {
  const sa = JSON.parse(ctx.secrets.service_account_json);
  const access = await fcmAccessToken(sa);
  const r = await fetch(`https://fcm.googleapis.com/v1/projects/${ctx.config.project_id || sa.project_id}/messages:send`, {
    method: 'POST', headers: { authorization: `Bearer ${access}`, 'content-type': 'application/json' },
    body: JSON.stringify({ message: { token, notification: { title: n.title, body: n.body }, data: { link: n.link ?? '/home' }, android: { priority: 'high', notification: { channel_id: 'learning' } } } }) });
  if (r.status === 404 || r.status === 400) return 'invalid_token';
  if (!r.ok) throw new Error(`FCM ${r.status}: ${(await r.text()).slice(0, 160)}`);
  return 'sent';
}

// ---- email
export async function sendEmail(type: string, ctx: ConnectorCtx, to: string, subject: string, html: string) {
  if (type === 'resend_email') {
    return http('https://api.resend.com/emails', { method: 'POST', headers: { authorization: `Bearer ${ctx.secrets.api_key}`, 'content-type': 'application/json' },
      body: JSON.stringify({ from: `${ctx.config.from_name || ctx.orgName} <${ctx.config.from_email}>`, to: [to], subject, html, reply_to: ctx.config.reply_to || undefined }) }, 'sent');
  }
  if (type === 'smtp_email') {
    const nodemailer = await import('nodemailer');
    const t = nodemailer.createTransport({ host: ctx.config.host, port: Number(ctx.config.port || 587), secure: Number(ctx.config.port) === 465, auth: { user: ctx.secrets.username, pass: ctx.secrets.password } });
    await t.sendMail({ from: `${ctx.config.from_name || ctx.orgName} <${ctx.config.from_email}>`, to, subject, html });
    return 'sent';
  }
  if (type === 'sendgrid_email') {
    return http('https://api.sendgrid.com/v3/mail/send', { method: 'POST', headers: { authorization: `Bearer ${ctx.secrets.api_key}`, 'content-type': 'application/json' },
      body: JSON.stringify({ personalizations: [{ to: [{ email: to }] }], from: { email: ctx.config.from_email, name: ctx.config.from_name || ctx.orgName }, subject, content: [{ type: 'text/html', value: html }] }) }, 'sent');
  }
  throw new Error('Not an email connector');
}

// ---- SMS
const twilioAuth = (c: ConnectorCtx) => 'Basic ' + Buffer.from(`${c.secrets.account_sid}:${c.secrets.auth_token}`).toString('base64');
async function twilioMessage(c: ConnectorCtx, fields: Record<string, string>) {
  const r = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(c.secrets.account_sid)}/Messages.json`, {
    method: 'POST', headers: { authorization: twilioAuth(c), 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(fields), signal: AbortSignal.timeout(15000) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`Twilio ${r.status}: ${j.message ?? r.statusText}`);
  return `sent (${j.sid ?? 'ok'})`;
}
/** Sends a text message. `text` is the rendered template; `params` are the template values in order (for DLT / approved templates). */
export async function sendSms(type: string, c: ConnectorCtx, to: string, text: string, params: string[] = []) {
  if (type === 'twilio_sms') {
    return twilioMessage(c, { To: to, Body: text.slice(0, 1600), ...(c.config.messaging_service_sid ? { MessagingServiceSid: c.config.messaging_service_sid } : { From: c.config.from_number }) });
  }
  if (type === 'msg91_sms') {
    // MSG91 Flow API: DLT-approved template, variables VAR1..n
    const vars = Object.fromEntries((params.length ? params : [text]).map((v, i) => [`var${i + 1}`, v.slice(0, 300)]));
    return http('https://control.msg91.com/api/v5/flow/', { method: 'POST', headers: { authkey: c.secrets.auth_key, 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({ template_id: c.config.template_id, short_url: '1', recipients: [{ mobiles: to.replace(/^\+/, ''), ...vars }] }) }, 'sent');
  }
  throw new Error('Not an SMS connector');
}

// ---- WhatsApp
/**
 * Business-initiated WhatsApp messages must use a template approved by Meta. When the notification template names one,
 * its body parameters {{1}}, {{2}}… are filled in order from `params`; otherwise a free-form text is sent
 * (only delivered inside the 24-hour customer-service window).
 */
export async function sendWhatsApp(type: string, c: ConnectorCtx, to: string, text: string, providerTemplate: string | null, params: string[], language = 'en') {
  if (type === 'meta_whatsapp') {
    const body = providerTemplate
      ? { messaging_product: 'whatsapp', to: to.replace(/^\+/, ''), type: 'template', template: { name: providerTemplate, language: { code: c.config.language || language }, components: params.length ? [{ type: 'body', parameters: params.map((t) => ({ type: 'text', text: t.slice(0, 1000) })) }] : [] } }
      : { messaging_product: 'whatsapp', to: to.replace(/^\+/, ''), type: 'text', text: { preview_url: true, body: text.slice(0, 4096) } };
    const r = await fetch(`https://graph.facebook.com/${c.config.api_version || 'v21.0'}/${encodeURIComponent(c.config.phone_number_id)}/messages`, {
      method: 'POST', headers: { authorization: `Bearer ${c.secrets.access_token}`, 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(15000) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(`WhatsApp ${r.status}: ${j.error?.message ?? r.statusText}`);
    return `sent (${j.messages?.[0]?.id ?? 'ok'})`;
  }
  if (type === 'twilio_whatsapp') {
    const from = `whatsapp:${String(c.config.from_number).replace(/^whatsapp:/, '')}`;
    return twilioMessage(c, providerTemplate
      ? { To: `whatsapp:${to}`, From: from, ContentSid: providerTemplate, ContentVariables: JSON.stringify(Object.fromEntries(params.map((v, i) => [String(i + 1), v]))) }
      : { To: `whatsapp:${to}`, From: from, Body: text.slice(0, 1600) });
  }
  throw new Error('Not a WhatsApp connector');
}

export const REGISTRY: Def[] = [
  { type: 'resend_email', name: 'Resend (email)', category: 'Email', description: 'Transactional email for reminders, escalations and digests via Resend.',
    config: [{ key: 'from_email', label: 'From address', type: 'email', required: true, placeholder: 'learning@yourdomain.com' }, { key: 'from_name', label: 'From name' }, { key: 'reply_to', label: 'Reply-to', type: 'email' }, { key: 'test_to', label: 'Send test to', type: 'email', required: true }],
    secrets: [{ key: 'api_key', label: 'API key', required: true }], events: [],
    test: (c) => sendEmail('resend_email', c, c.config.test_to, 'Elevate connector test', '<p>Your email connector is working.</p>') },
  { type: 'smtp_email', name: 'SMTP (email)', category: 'Email', description: 'Send email through any SMTP server, e.g. Microsoft 365 or Amazon SES.',
    config: [{ key: 'host', label: 'Host', required: true }, { key: 'port', label: 'Port', type: 'number', placeholder: '587' }, { key: 'from_email', label: 'From address', type: 'email', required: true }, { key: 'from_name', label: 'From name' }, { key: 'test_to', label: 'Send test to', type: 'email', required: true }],
    secrets: [{ key: 'username', label: 'Username', required: true }, { key: 'password', label: 'Password', required: true }], events: [],
    test: (c) => sendEmail('smtp_email', c, c.config.test_to, 'Elevate connector test', '<p>Your SMTP connector is working.</p>') },
  { type: 'sendgrid_email', name: 'SendGrid (email)', category: 'Email', description: 'Transactional email through Twilio SendGrid.',
    config: [{ key: 'from_email', label: 'From address (verified sender)', type: 'email', required: true }, { key: 'from_name', label: 'From name' }, { key: 'test_to', label: 'Send test to', type: 'email', required: true }],
    secrets: [{ key: 'api_key', label: 'API key', required: true }], events: [],
    test: async (c) => sendEmail('sendgrid_email', c, c.config.test_to, `Test from ${c.orgName}`, '<p>Your SendGrid connector works.</p>') },
  { type: 'twilio_sms', name: 'Twilio SMS', category: 'SMS', description: 'Text-message reminders and alerts worldwide through Twilio Programmable Messaging.',
    config: [{ key: 'from_number', label: 'From number (E.164)', placeholder: '+14155550100', help: 'Or use a Messaging Service SID below' }, { key: 'messaging_service_sid', label: 'Messaging Service SID (optional)', placeholder: 'MG…' },
      { key: 'test_to', label: 'Send test to (E.164)', placeholder: '+9198XXXXXXXX', required: true }],
    secrets: [{ key: 'account_sid', label: 'Account SID', required: true }, { key: 'auth_token', label: 'Auth token', required: true }], events: [],
    test: async (c) => sendSms('twilio_sms', c, c.config.test_to, `${c.orgName}: your SMS connector works.`) },
  { type: 'msg91_sms', name: 'MSG91 SMS (India, DLT)', category: 'SMS', description: 'DLT-compliant SMS in India through the MSG91 Flow API. Template values are sent as VAR1, VAR2… in the order they appear in the notification template.',
    config: [{ key: 'template_id', label: 'DLT flow / template ID', required: true }, { key: 'test_to', label: 'Send test to (E.164)', placeholder: '+9198XXXXXXXX', required: true }],
    secrets: [{ key: 'auth_key', label: 'Auth key', required: true }], events: [],
    test: async (c) => sendSms('msg91_sms', c, c.config.test_to, 'Connector test', [c.orgName, 'Connector test']) },
  { type: 'meta_whatsapp', name: 'WhatsApp Business (Meta Cloud API)', category: 'WhatsApp', description: 'Reminders and alerts on WhatsApp through the official Meta Cloud API. Use Meta-approved templates for messages outside the 24-hour window.',
    config: [{ key: 'phone_number_id', label: 'Phone number ID', required: true }, { key: 'api_version', label: 'Graph API version', placeholder: 'v21.0' }, { key: 'language', label: 'Default template language', placeholder: 'en' },
      { key: 'test_template', label: 'Approved template for the test', placeholder: 'hello_world' }, { key: 'test_to', label: 'Send test to (E.164)', placeholder: '+9198XXXXXXXX', required: true }],
    secrets: [{ key: 'access_token', label: 'Permanent access token', required: true }], events: [],
    test: async (c) => sendWhatsApp('meta_whatsapp', c, c.config.test_to, `${c.orgName}: your WhatsApp connector works.`, c.config.test_template || 'hello_world', [], c.config.language || 'en_US') },
  { type: 'twilio_whatsapp', name: 'WhatsApp via Twilio', category: 'WhatsApp', description: 'WhatsApp messages through Twilio. Put an approved Content Template SID (HX…) on the notification template to send outside the 24-hour window.',
    config: [{ key: 'from_number', label: 'WhatsApp sender (E.164)', placeholder: '+14155238886', required: true }, { key: 'test_to', label: 'Send test to (E.164)', required: true }],
    secrets: [{ key: 'account_sid', label: 'Account SID', required: true }, { key: 'auth_token', label: 'Auth token', required: true }], events: [],
    test: async (c) => sendWhatsApp('twilio_whatsapp', c, c.config.test_to, `${c.orgName}: your WhatsApp connector works.`, null, []) },
  { type: 'slack', name: 'Slack', category: 'Messaging', description: 'Post completions, certificates and competition results to a Slack channel.',
    config: [{ key: 'channel_label', label: 'Channel (for reference)', placeholder: '#learning-wins' }], secrets: [{ key: 'webhook_url', label: 'Incoming webhook URL', type: 'url', required: true }],
    events: [...EVENTS], test: (c) => http(safeUrl(c.secrets.webhook_url), { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text: ':white_check_mark: Elevate connector test' }) }),
    dispatch: (c, e) => http(safeUrl(c.secrets.webhook_url), { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text: describeEvent(e) }) }) },
  { type: 'ms_teams', name: 'Microsoft Teams', category: 'Messaging', description: 'Announce results in a Teams channel via an incoming webhook or Workflows URL.',
    config: [], secrets: [{ key: 'webhook_url', label: 'Webhook URL', type: 'url', required: true }], events: [...EVENTS],
    test: (c) => http(safeUrl(c.secrets.webhook_url), { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text: 'Elevate connector test ✅' }) }),
    dispatch: (c, e) => http(safeUrl(c.secrets.webhook_url), { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text: describeEvent(e) }) }) },
  { type: 'webhook', name: 'Generic webhook', category: 'Automation', description: 'Send signed JSON events to any endpoint (Power Automate, Zapier, your HRIS or data lake).',
    config: [{ key: 'url', label: 'Endpoint URL', type: 'url', required: true }], secrets: [{ key: 'signing_secret', label: 'Signing secret (HMAC-SHA256)', required: true, help: 'Sent as X-Elevate-Signature: sha256=<hex>' }],
    events: [...EVENTS],
    test: (c) => signedPost(c, { event: 'connector.test', payload: {}, occurred_at: new Date().toISOString(), org: c.orgName }),
    dispatch: (c, e) => signedPost(c, e) },
  { type: 'xapi_lrs', name: 'xAPI Learning Record Store', category: 'Learning records', description: 'Forward completions as xAPI statements to an LRS (e.g. Watershed, SCORM Cloud, Learning Locker).',
    config: [{ key: 'endpoint', label: 'LRS endpoint', type: 'url', required: true, placeholder: 'https://lrs.example.com/xapi/' }, { key: 'activity_base', label: 'Activity IRI base', placeholder: 'https://elevate.app/modules/' }],
    secrets: [{ key: 'key', label: 'Key', required: true }, { key: 'secret', label: 'Secret', required: true }], events: ['attempt.completed'],
    test: async (c) => { await http(new URL('about', safeUrl(c.config.endpoint)).toString(), { headers: { 'X-Experience-API-Version': '1.0.3', authorization: basic(c) } }); return 'LRS reachable'; },
    dispatch: (c, e) => http(new URL('statements', safeUrl(c.config.endpoint)).toString(), { method: 'POST', headers: { 'content-type': 'application/json', 'X-Experience-API-Version': '1.0.3', authorization: basic(c) },
      body: JSON.stringify(xapiStatement(c, e)) }) },
  { type: 'fcm_push', name: 'Firebase Cloud Messaging', category: 'Push', description: 'Push notifications to the Android app (and web push via FCM).',
    config: [{ key: 'project_id', label: 'Firebase project ID', required: true }, { key: 'test_token', label: 'Device token for test (optional)' }],
    secrets: [{ key: 'service_account_json', label: 'Service account JSON', type: 'textarea', required: true }], events: [],
    test: async (c) => { const sa = JSON.parse(c.secrets.service_account_json); await fcmAccessToken(sa); return c.config.test_token ? sendFcm(c, c.config.test_token, { title: 'Elevate', body: 'Push connector test' }) : 'Authenticated with Firebase'; } },
  { type: 'anthropic', name: 'Anthropic Claude', category: 'AI', description: 'Powers the document-to-course engine, scene touch-ups and question drafting.',
    config: [{ key: 'model', label: 'Model', placeholder: 'claude-sonnet-5-5' }], secrets: [{ key: 'api_key', label: 'API key', required: true }], events: [],
    test: (c) => http('https://api.anthropic.com/v1/messages', { method: 'POST', headers: { 'x-api-key': c.secrets.api_key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({ model: c.config.model || 'claude-sonnet-5-5', max_tokens: 5, messages: [{ role: 'user', content: 'ping' }] }) }, 'Model responded') },
  { type: 'openai', name: 'OpenAI', category: 'AI', description: 'Alternative AI provider for course generation.',
    config: [{ key: 'model', label: 'Model', placeholder: 'gpt-4o-mini' }, { key: 'base_url', label: 'Base URL (optional)', type: 'url' }], secrets: [{ key: 'api_key', label: 'API key', required: true }], events: [],
    test: (c) => http(`${c.config.base_url || 'https://api.openai.com/v1'}/models`, { headers: { authorization: `Bearer ${c.secrets.api_key}` } }, 'Authenticated') },
  { type: 'gemini', name: 'Google Gemini', category: 'AI', description: 'Use a Google Gemini API key for the document-to-course engine, scene touch-ups and question drafting.',
    config: [{ key: 'model', label: 'Model (optional)', placeholder: GEMINI_DEFAULT_MODEL }], secrets: [{ key: 'api_key', label: 'API key', required: true, help: 'From Google AI Studio. Leave Model blank to use the default.' }], events: [],
    test: (c) => http(`${GEMINI_BASE}/${geminiModelPath(c.config.model)}`, { headers: { 'x-goog-api-key': c.secrets.api_key } }, 'Key and model are valid') },
  { type: 'azure_openai', name: 'Azure OpenAI', category: 'AI', description: 'Use your organisation’s Azure OpenAI deployment (data stays in your tenant).',
    config: [{ key: 'endpoint', label: 'Endpoint', type: 'url', required: true }, { key: 'deployment', label: 'Deployment name', required: true }, { key: 'api_version', label: 'API version', placeholder: '2024-06-01' }],
    secrets: [{ key: 'api_key', label: 'API key', required: true }], events: [],
    test: (c) => http(`${String(c.config.endpoint).replace(/\/$/, '')}/openai/deployments/${c.config.deployment}/chat/completions?api-version=${c.config.api_version || '2024-06-01'}`,
      { method: 'POST', headers: { 'api-key': c.secrets.api_key, 'content-type': 'application/json' }, body: JSON.stringify({ messages: [{ role: 'user', content: 'ping' }], max_tokens: 3 }) }, 'Deployment responded') },
  { type: 'rest_user_sync', name: 'HRIS / REST user sync', category: 'Identity & HR', description: 'Pull employees from any HR system JSON API and create, update or deactivate users automatically.',
    config: [{ key: 'url', label: 'Employees endpoint', type: 'url', required: true }, { key: 'list_path', label: 'Path to list in response', placeholder: 'data.employees' },
      { key: 'map_email', label: 'Field: email', placeholder: 'workEmail', required: true }, { key: 'map_name', label: 'Field: full name', placeholder: 'displayName' },
      { key: 'map_title', label: 'Field: job title', placeholder: 'jobTitle' }, { key: 'map_unit', label: 'Field: unit code', placeholder: 'location.code' },
      { key: 'map_manager', label: 'Field: manager email', placeholder: 'manager.email' }, { key: 'map_active', label: 'Field: active flag', placeholder: 'active' }],
    secrets: [{ key: 'auth_header', label: 'Authorization header value', placeholder: 'Bearer …' }], events: [],
    test: async (c) => { const r = await fetch(safeUrl(c.config.url), { headers: c.secrets.auth_header ? { authorization: c.secrets.auth_header } : {}, signal: AbortSignal.timeout(15000) }); if (!r.ok) throw new Error(`${r.status}`);
      const list = pick(await r.json(), c.config.list_path); if (!Array.isArray(list)) throw new Error('List path did not resolve to an array'); return `Found ${list.length} employees`; } },
  { type: 'scim', name: 'SCIM 2.0 provisioning (inbound)', category: 'Identity & HR', inbound: true, description: 'Let Microsoft Entra ID, Okta or another IdP provision and deprovision users automatically. Endpoint: /api/scim/v2',
    config: [{ key: 'default_role', label: 'Default role key for new users', placeholder: 'learner' }], secrets: [{ key: 'token', label: 'Bearer token (generated)', required: true, help: 'Paste this token into your IdP. Rotate any time.' }], events: [],
    test: async (c) => (c.secrets.token?.length >= 24 ? 'Token configured' : Promise.reject(new Error('Token must be at least 24 characters'))) },
];

export const byType = (t: string) => REGISTRY.find((d) => d.type === t);
export function pick(o: unknown, path?: string): any { if (!path) return o; return path.split('.').reduce<any>((a, k) => (a == null ? a : a[k]), o); }
const basic = (c: ConnectorCtx) => 'Basic ' + Buffer.from(`${c.secrets.key}:${c.secrets.secret}`).toString('base64');
async function signedPost(c: ConnectorCtx, e: EventPayload) {
  const body = JSON.stringify(e);
  const sig = crypto.createHmac('sha256', c.secrets.signing_secret).update(body).digest('hex');
  return http(safeUrl(c.config.url), { method: 'POST', headers: { 'content-type': 'application/json', 'x-elevate-signature': `sha256=${sig}`, 'x-elevate-event': e.event }, body });
}
export function xapiStatement(c: ConnectorCtx, e: EventPayload) {
  const p = e.payload; const base = c.config.activity_base || 'https://elevate.app/modules/';
  return {
    actor: { objectType: 'Agent', mbox: `mailto:${p.user_email}` },
    verb: p.success === 'passed' ? { id: 'http://adlnet.gov/expapi/verbs/passed', display: { 'en-US': 'passed' } } : { id: 'http://adlnet.gov/expapi/verbs/failed', display: { 'en-US': 'failed' } },
    object: { objectType: 'Activity', id: `${base}${p.module_id}`, definition: { name: { 'en-US': p.module_title }, type: 'http://adlnet.gov/expapi/activities/lesson' } },
    result: { success: p.success === 'passed', completion: true, score: { scaled: Number(p.score_scaled ?? 0) }, duration: `PT${Number(p.duration_sec ?? 0)}S` },
    timestamp: p.completed_at ?? e.occurred_at,
  };
}
