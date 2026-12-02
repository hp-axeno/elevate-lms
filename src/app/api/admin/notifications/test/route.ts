import { z } from 'zod';
import { assertPerm, HttpError, jsonError } from '@/lib/session';
import { supabaseAdmin } from '@/lib/supabase/server';
import { loadCtx, templatedEmailHtml } from '@/lib/connectors/dispatch';
import { sendEmail, sendFcm, sendSms, sendWhatsApp } from '@/lib/connectors/registry';
import { render, sampleVars, toE164 } from '@/lib/notifications/templates';

export const runtime = 'nodejs';
const Body = z.object({ channel: z.enum(['email', 'sms', 'whatsapp', 'push']), to: z.string().min(3).max(4096), kind: z.string().max(60), subject: z.string().max(500), body: z.string().min(1).max(5000),
  provider_template: z.string().max(200).nullish(), language: z.string().max(20).nullish() });

/** Sends one message through the configured connector using sample data, so admins can check wording and delivery. */
export async function POST(req: Request) {
  try {
    const s = await assertPerm('templates.manage', 'settings.manage');
    const b = Body.parse(await req.json());
    const db = supabaseAdmin();
    const suffix = { email: '_email', sms: '_sms', whatsapp: '_whatsapp', push: 'fcm_push' }[b.channel];
    const { data: conns } = await db.from('connectors').select('*').eq('org_id', s.profile.org_id).eq('is_enabled', true);
    const c = (conns ?? []).find((x) => x.type.endsWith(suffix));
    if (!c) throw new HttpError(400, `No ${b.channel} connector is switched on`);
    const ctx = await loadCtx(db, c);
    const vars = sampleVars(b.kind, s.branding.product_name, ctx.orgName, process.env.NEXT_PUBLIC_SITE_URL);
    const text = render(b.body, vars); const subject = render(b.subject || '{{title}}', vars);
    const params = [...b.body.matchAll(/\{\{\s*([a-z_]+)\s*\}\}/gi)].map((m) => (vars as Record<string, string>)[m[1]!.toLowerCase()] ?? '');
    let result: string;
    if (b.channel === 'email') result = await sendEmail(c.type, ctx, b.to, `[Test] ${subject}`, templatedEmailHtml({ product_name: s.branding.product_name, colors: s.branding.colors as unknown as Record<string, string> }, subject, text));
    else if (b.channel === 'push') result = await sendFcm(ctx, b.to, { title: subject, body: text, link: '/home' });
    else {
      const to = toE164(b.to); if (!to) throw new HttpError(400, 'Enter the number in international format, e.g. +919812345678');
      result = b.channel === 'sms' ? await sendSms(c.type, ctx, to, text, params) : await sendWhatsApp(c.type, ctx, to, text, b.provider_template || null, params, b.language || 'en');
    }
    return Response.json({ result: `Test ${b.channel} ${result}` });
  } catch (e) { return jsonError(e); }
}
