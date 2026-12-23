// Notification events, channels and the {{variable}} template language. Shared by the admin UI and the dispatcher.
export const CHANNELS = [
  { key: 'email', label: 'Email', limit: 0 }, { key: 'sms', label: 'SMS', limit: 640 }, { key: 'whatsapp', label: 'WhatsApp', limit: 1024 },
  { key: 'push', label: 'Mobile push', limit: 240 }, { key: 'in_app', label: 'In-app', limit: 500 },
] as const;
export type Channel = (typeof CHANNELS)[number]['key'];

export const EVENTS: { key: string; label: string; sample: { title: string; message: string } }[] = [
  { key: 'assigned', label: 'Learning assigned', sample: { title: 'New learning assigned: Defender 110 Product Walkaround', message: 'Your manager assigned this course. Due 12 Dec.' } },
  { key: 'mandatory_reminder', label: 'Mandatory learning reminder', sample: { title: 'Reminder: Data Privacy Essentials is due in 3 days', message: 'Complete it on time to earn the Always On Time badge.' } },
  { key: 'team_overdue', label: 'Team member overdue (to manager)', sample: { title: 'Rohan Mehta is overdue on Data Privacy Essentials', message: 'It was due on 28 Nov.' } },
  { key: 'quiz_result', label: 'Quiz result', sample: { title: 'Passed: Brake System Fundamentals', message: 'You scored 92%. +180 XP' } },
  { key: 'certification', label: 'Certificate issued', sample: { title: 'Certified: Jaguar Sales Professional', message: 'Your certificate is ready to download.' } },
  { key: 'badge', label: 'Badge unlocked', sample: { title: 'Badge unlocked: Quiz Master', message: 'Five perfect scores. Outstanding.' } },
  { key: 'level_up', label: 'Level up', sample: { title: 'You reached level 6: Specialist', message: 'Keep going to unlock Expert.' } },
  { key: 'challenge', label: 'Challenge from a colleague', sample: { title: 'Priya challenged you on Range Rover Sport', message: 'Accept within 48 hours.' } },
  { key: 'competition', label: 'Competition update', sample: { title: 'North Region Product Sprint starts today', message: 'Answer 10 questions in 3 minutes. Top team wins.' } },
  { key: 'workflow', label: 'Review and approval', sample: { title: 'Approval needed: Brand & Training approval: EV Battery Care', message: 'Submitted by Neha Kapoor.' } },
  { key: 'comment_reply', label: 'Reply to my comment', sample: { title: 'Arjun replied to your comment', message: '“Great tip, I use the same walkaround order.”' } },
  { key: 'mention', label: 'Mentioned in a discussion', sample: { title: 'You were mentioned in Defender 110 Product Walkaround', message: '@you what do you show first on the walkaround?' } },
  { key: 'ai_ready', label: 'AI course draft ready', sample: { title: 'Your AI course draft is ready', message: '15 scenes and 14 questions generated from your document.' } },
  { key: 'ai_guardrail', label: 'AI rules breached again (to admins)', sample: { title: 'AI rules breached again', message: 'Priya Shah has broken the AI rules 2 times in 30 days. Latest: personal data found in an uploaded document.' } },
];
export const eventLabel = (k: string) => EVENTS.find((e) => e.key === k)?.label ?? k.replace(/_/g, ' ');

export const VARIABLES = [
  { key: 'first_name', label: 'Recipient first name' }, { key: 'full_name', label: 'Recipient full name' }, { key: 'title', label: 'Notification title' },
  { key: 'message', label: 'Notification message' }, { key: 'link', label: 'Link to open (absolute URL)' }, { key: 'org_name', label: 'Organisation name' },
  { key: 'product_name', label: 'Platform name' }, { key: 'date', label: 'Today’s date' },
];
export type Vars = Record<(typeof VARIABLES)[number]['key'], string>;

/** Replaces {{name}} (and {{ name }}) placeholders. Unknown variables are left empty. HTML escaping is done by the caller. */
export function render(tpl: string, vars: Partial<Vars>, escape?: (s: string) => string): string {
  return tpl.replace(/\{\{\s*([a-z_]+)\s*\}\}/gi, (_, k: string) => { const v = (vars as Record<string, string>)[k.toLowerCase()] ?? ''; return escape ? escape(v) : v; });
}
export const unknownVariables = (tpl: string) => [...tpl.matchAll(/\{\{\s*([a-z_]+)\s*\}\}/gi)].map((m) => m[1]!.toLowerCase()).filter((k) => !VARIABLES.some((v) => v.key === k));

export const DEFAULT_TEMPLATES: Record<Channel, { subject: string; body: string }> = {
  email: { subject: '{{title}}', body: 'Hi {{first_name}},\n\n{{message}}\n\nOpen: {{link}}\n\n{{product_name}}' },
  sms: { subject: '', body: '{{product_name}}: {{title}}. {{link}}' },
  whatsapp: { subject: '', body: 'Hi {{first_name}}, {{title}}\n{{message}}\n{{link}}' },
  push: { subject: '{{title}}', body: '{{message}}' },
  in_app: { subject: '{{title}}', body: '{{message}}' },
};

export function sampleVars(eventKey: string, productName = 'Elevate', orgName = 'JLR India', site = ''): Vars {
  const e = EVENTS.find((x) => x.key === eventKey) ?? EVENTS[0]!;
  return { first_name: 'Priya', full_name: 'Priya Sharma', title: e.sample.title, message: e.sample.message, link: `${site || 'https://learn.elevatelms.com'}/home`, org_name: orgName, product_name: productName,
    date: new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) };
}

/** Normalises a phone number to E.164 (+<country><number>). Indian 10-digit numbers get +91. */
export function toE164(raw: string | null | undefined, defaultCountry = '91'): string | null {
  if (!raw) return null; const d = raw.replace(/[^\d+]/g, '');
  if (/^\+\d{8,15}$/.test(d)) return d;
  if (/^00\d{8,15}$/.test(d)) return '+' + d.slice(2);
  if (/^0?\d{10}$/.test(d)) return `+${defaultCountry}${d.replace(/^0/, '')}`;
  return null;
}
