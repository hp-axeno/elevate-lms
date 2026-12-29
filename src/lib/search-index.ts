// Pages, features, settings and configurations that global search can jump to, filtered by the viewer's permissions.
export type FeatureEntry = { label: string; href: string; group: 'Feature' | 'Setting' | 'Configuration' | 'My account'; keywords: string; perms?: string[] };

export const FEATURES: FeatureEntry[] = [
  { label: 'Home', href: '/home', group: 'Feature', keywords: 'dashboard start today streak xp mandatory' },
  { label: 'Explore courses', href: '/learn', group: 'Feature', keywords: 'catalogue course library browse learning paths topics' },
  { label: 'Compete and leaderboards', href: '/compete', group: 'Feature', keywords: 'leaderboard challenge colleague ranking points competition quiz battle' },
  { label: 'Live sessions', href: '/sessions', group: 'Feature', keywords: 'instructor led classroom virtual webinar calendar attendance' },
  { label: 'My profile, badges and XP', href: '/me', group: 'My account', keywords: 'profile badges level xp history skills' },
  { label: 'My certificates', href: '/me/certificates', group: 'My account', keywords: 'certificate download pdf verify certification' },
  { label: 'Notification preferences', href: '/me#preferences', group: 'My account', keywords: 'notifications email push sms whatsapp mobile number quiet theme dark mode sound' },
  { label: 'My team', href: '/team', group: 'Feature', keywords: 'team reportees progress overdue assign manager', perms: ['reports.view'] },
  { label: 'Insights and reports', href: '/insights', group: 'Feature', keywords: 'analytics reports dashboard export csv completion most missed questions', perms: ['reports.view', 'reports.aggregate'] },
  { label: 'Manage competitions', href: '/compete/manage', group: 'Feature', keywords: 'create competition team unit regional contest', perms: ['competitions.create', 'competitions.manage'] },
  { label: 'Content studio', href: '/studio', group: 'Feature', keywords: 'create course module catalogue learning path author editor versions', perms: ['content.create'] },
  { label: 'Import a SCORM package', href: '/studio?import=scorm', group: 'Feature', keywords: 'scorm 1.2 2004 zip upload articulate storyline captivate rise package', perms: ['content.create'] },
  { label: 'AI course builder', href: '/studio/ai', group: 'Feature', keywords: 'ai generate course quiz word pdf powerpoint ppt document gamified', perms: ['ai.generate'] },
  { label: 'Approvals inbox', href: '/approvals', group: 'Feature', keywords: 'review approve reject workflow tasks pending', perms: ['content.approve', 'content.create'] },
  { label: 'Admin console', href: '/admin', group: 'Setting', keywords: 'administration settings console', perms: ['users.manage', 'branding.manage', 'settings.manage', 'workflows.manage', 'templates.manage'] },
  { label: 'Branding: colours, logo and fonts', href: '/admin/branding', group: 'Setting', keywords: 'brand theme colour color logo font typography white label terminology', perms: ['branding.manage'] },
  { label: 'AI settings: brand voice and guardrails', href: '/admin/ai', group: 'Setting', keywords: 'ai voice tone guardrails rules banned words disclaimer topics prompt course generator', perms: ['ai.guardrails.manage'] },
  { label: 'AI templates: course layouts for the AI builder', href: '/admin/ai-templates', group: 'Setting', keywords: 'ai template templates layout scenes slots story microlearning policy quick reference course builder', perms: ['ai.guardrails.manage'] },
  { label: 'Users and bulk import', href: '/admin/users', group: 'Setting', keywords: 'users invite import csv deactivate accounts people', perms: ['users.manage'] },
  { label: 'Hierarchy and org structure', href: '/admin/hierarchy', group: 'Setting', keywords: 'hierarchy levels units region dealership org chart managers reporting lines', perms: ['hierarchy.manage'] },
  { label: 'Roles and permissions', href: '/admin/roles', group: 'Setting', keywords: 'rbac roles permissions access data scope', perms: ['roles.manage'] },
  { label: 'Connectors and integrations', href: '/admin/connectors', group: 'Configuration', keywords: 'integrations connectors email smtp resend sendgrid slack teams webhook xapi lrs scim hris ai openai anthropic gemini google', perms: ['connectors.manage'] },
  { label: 'SMS configuration', href: '/admin/connectors', group: 'Configuration', keywords: 'sms twilio msg91 text message dlt', perms: ['connectors.manage'] },
  { label: 'WhatsApp configuration', href: '/admin/connectors', group: 'Configuration', keywords: 'whatsapp meta cloud api twilio business', perms: ['connectors.manage'] },
  { label: 'Email configuration', href: '/admin/connectors', group: 'Configuration', keywords: 'email smtp resend sendgrid sender', perms: ['connectors.manage'] },
  { label: 'Notification templates', href: '/admin/notifications', group: 'Configuration', keywords: 'notification templates email sms whatsapp push wording reminders message', perms: ['templates.manage', 'settings.manage'] },
  { label: 'Certificate templates', href: '/admin/certificates', group: 'Configuration', keywords: 'certificate template pdf design upload signature certification', perms: ['templates.manage', 'content.create'] },
  { label: 'Workflows designer', href: '/admin/workflows', group: 'Configuration', keywords: 'workflow approval review designer drag drop process', perms: ['workflows.manage'] },
  { label: 'Gamification: points, badges, levels', href: '/admin/gamification', group: 'Configuration', keywords: 'gamification points xp badges levels quiz template timer combo confetti', perms: ['gamification.manage'] },
  { label: 'Announcements and job aids', href: '/admin/announcements', group: 'Setting', keywords: 'announcement banner news job aid', perms: ['announcements.manage'] },
  { label: 'Community moderation', href: '/admin/moderation', group: 'Setting', keywords: 'moderation comments reports hide', perms: ['community.moderate'] },
  { label: 'Audit log', href: '/admin/audit', group: 'Setting', keywords: 'audit log history trail changes who did what export', perms: ['audit.view'] },
  { label: 'Reminders and organisation settings', href: '/admin/settings', group: 'Setting', keywords: 'reminders policies enrolment rules quiet hours retention settings', perms: ['settings.manage'] },
];

export function searchFeatures(q: string, perms: Set<string>, limit = 8): FeatureEntry[] {
  const terms = q.toLowerCase().split(/\s+/).filter(Boolean); if (!terms.length) return [];
  return FEATURES.filter((f) => !f.perms || f.perms.some((p) => perms.has(p)))
    .map((f) => { const hay = `${f.label} ${f.keywords}`.toLowerCase(); const score = terms.reduce((a, t) => a + (f.label.toLowerCase().includes(t) ? 3 : hay.includes(t) ? 1 : -10), 0); return { f, score }; })
    .filter((x) => x.score > 0).sort((a, b) => b.score - a.score).slice(0, limit).map((x) => x.f);
}
