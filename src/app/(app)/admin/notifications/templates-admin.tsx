'use client';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { AlertTriangle, Bell, CheckCircle2, Mail, MessageCircle, MessageSquareText, Plug, Save, Send, Smartphone, Upload } from 'lucide-react';
import { supabaseBrowser } from '@/lib/supabase/client';
import { DEFAULT_TEMPLATES, EVENTS, VARIABLES, render, sampleVars, unknownVariables, type Channel } from '@/lib/notifications/templates';
import { ReviewPanel } from '@/components/review-panel';
import { Field, Modal, Spinner, StatusPill, Switch, toast } from '@/components/ui';
import { cn } from '@/lib/utils';

type T = { id: string; kind: string; channel: Channel; name: string; subject: string; body: string; provider_template: string | null; language: string; is_enabled: boolean; status: string; published_body: string | null; published_at: string | null };
const CH: { key: Exclude<Channel, 'in_app'>; label: string; icon: typeof Mail }[] = [
  { key: 'email', label: 'Email', icon: Mail }, { key: 'sms', label: 'SMS', icon: MessageSquareText }, { key: 'whatsapp', label: 'WhatsApp', icon: MessageCircle }, { key: 'push', label: 'Push', icon: Smartphone },
];

export function NotificationTemplates({ templates, orgId, productName, canPublish, connectors }: {
  templates: T[]; orgId: string; productName: string; canPublish: boolean; connectors: Record<'email' | 'sms' | 'whatsapp' | 'push', string | null>; myPhone?: string;
}) {
  const router = useRouter(); const sb = supabaseBrowser(); const sp = useSearchParams();
  const focus = templates.find((t) => t.id === sp.get('template'));
  const [kind, setKind] = useState(focus?.kind ?? EVENTS[0]!.key); const [ch, setCh] = useState<Exclude<Channel, 'in_app'>>((focus?.channel as 'email') ?? 'email');
  const existing = templates.find((t) => t.kind === kind && t.channel === ch);
  const blank = (): Omit<T, 'id' | 'status' | 'published_body' | 'published_at'> => ({ kind, channel: ch, name: `${EVENTS.find((e) => e.key === kind)?.label} · ${ch}`, ...DEFAULT_TEMPLATES[ch], provider_template: null, language: 'en', is_enabled: true });
  const [draft, setDraft] = useState(existing ?? blank()); const [busy, setBusy] = useState(false); const [dirty, setDirty] = useState(false); const [test, setTest] = useState(false); const [to, setTo] = useState('');
  useEffect(() => { setDraft(existing ?? blank()); setDirty(false); }, [kind, ch, existing?.id, existing?.status]); // eslint-disable-line react-hooks/exhaustive-deps
  const vars = useMemo(() => sampleVars(kind, productName), [kind, productName]);
  const put = (p: Partial<T>) => { setDraft((d) => ({ ...d, ...p })); setDirty(true); };
  const bad = unknownVariables(draft.subject + ' ' + draft.body);
  const status = (k: string, c: string) => templates.find((t) => t.kind === k && t.channel === c);
  const locked = (existing as T | undefined)?.status === 'in_review';

  async function save(): Promise<boolean> {
    if (bad.length) { toast.error(`Unknown variable: {{${bad[0]}}}`); return false; }
    if (!draft.body.trim()) { toast.error('Write the message'); return false; }
    setBusy(true);
    const row = { org_id: orgId, kind, channel: ch, name: draft.name, subject: draft.subject, body: draft.body, provider_template: draft.provider_template || null, language: draft.language || 'en', is_enabled: draft.is_enabled };
    const { error } = existing ? await sb.from('notification_templates').update(row).eq('id', (existing as T).id) : await sb.from('notification_templates').insert(row);
    setBusy(false);
    if (error) { toast.error(error.message); return false; }
    setDirty(false); toast.success('Saved as draft'); router.refresh(); return true;
  }
  async function publishNow() {
    if (dirty && !(await save())) return;
    const id = (existing as T | undefined)?.id ?? (await sb.from('notification_templates').select('id').eq('kind', kind).eq('channel', ch).single()).data?.id;
    const { error } = await sb.from('notification_templates').update({ status: 'published' }).eq('id', id);
    if (error) toast.error(error.message); else { toast.success('Live now'); router.refresh(); }
  }
  async function sendTest() {
    setBusy(true);
    const r = await fetch('/api/admin/notifications/test', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ channel: ch, to, kind, subject: draft.subject, body: draft.body, provider_template: draft.provider_template, language: draft.language }) });
    const j = await r.json(); setBusy(false);
    if (!r.ok) return toast.error(j.error); toast.success(j.result ?? 'Sent'); setTest(false);
  }
  const insert = (k: string) => put({ body: `${draft.body}{{${k}}}` });
  const rendered = { subject: render(draft.subject, vars), body: render(draft.body, vars) };
  const sms = rendered.body.length; const segments = sms <= 160 ? 1 : Math.ceil(sms / 153);

  return (
    <div className="grid lg:grid-cols-[260px_1fr] gap-5">
      <aside className="card p-2 h-fit lg:sticky lg:top-20">
        <p className="eyebrow px-2 py-1">Events</p>
        <ul className="space-y-0.5">{EVENTS.map((e) => (
          <li key={e.key}><button onClick={() => setKind(e.key)} className={cn('w-full text-left px-3 py-2 rounded-brand text-sm', kind === e.key ? 'bg-primary text-primary-fg' : 'hover:bg-ink/5')}>
            <span className="block">{e.label}</span>
            <span className="flex gap-1 mt-1">{CH.map((c) => { const t = status(e.key, c.key); const I = c.icon; return <I key={c.key} aria-label={c.label} className={cn('h-3.5 w-3.5', !t ? 'opacity-25' : t.published_body && t.is_enabled ? 'text-success' : 'text-warning')} />; })}</span>
          </button></li>))}</ul>
        <p className="text-[11px] text-muted px-3 py-2">Green: live · amber: draft or in review · faded: not set up (in-app only)</p>
      </aside>
      <div className="space-y-4 min-w-0">
        <div className="flex gap-1 border-b border-line overflow-x-auto">{CH.map((c) => { const I = c.icon; const t = status(kind, c.key); return (
          <button key={c.key} onClick={() => setCh(c.key)} className={cn('px-3 py-2 text-sm flex items-center gap-1.5 border-b-2 -mb-px whitespace-nowrap', ch === c.key ? 'border-ink font-medium' : 'border-transparent text-muted')}>
            <I className="h-4 w-4" />{c.label}{t && <StatusPill status={t.published_body ? (t.status === 'published' ? 'published' : t.status) : t.status} />}</button>); })}</div>
        {!connectors[ch] && <div className="card p-3 text-sm flex items-center gap-2 border-warning/40 bg-warning/5"><Plug className="h-4 w-4 text-warning" />No {CH.find((c) => c.key === ch)!.label} connector is switched on, so these messages are skipped. <Link href="/admin/connectors" className="text-accent underline">Set one up</Link></div>}
        {existing && <ReviewPanel entityType="notification_template" entityId={(existing as T).id} status={(existing as T).status} beforeSubmit={async () => (dirty ? save() : true)} onChange={() => router.refresh()} />}
        <div className="grid xl:grid-cols-[1fr_380px] gap-5">
          <fieldset disabled={locked} className="card p-5 space-y-4">
            <div className="flex items-center justify-between"><p className="eyebrow">{EVENTS.find((e) => e.key === kind)?.label} · {CH.find((c) => c.key === ch)!.label}</p>
              <Switch checked={draft.is_enabled} onChange={(v) => put({ is_enabled: v })} label="Send on this channel" /></div>
            {(ch === 'email' || ch === 'push') && <Field label={ch === 'email' ? 'Subject' : 'Title'}><input className="input" value={draft.subject} onChange={(e) => put({ subject: e.target.value })} /></Field>}
            <Field label="Message" hint={ch === 'sms' ? `${sms} characters · ${segments} SMS segment${segments > 1 ? 's' : ''}` : undefined}><textarea className="input font-mono text-sm" rows={ch === 'email' ? 9 : 5} value={draft.body} onChange={(e) => put({ body: e.target.value })} /></Field>
            <div><p className="label">Insert a variable</p><div className="flex flex-wrap gap-1">{VARIABLES.map((v) => <button type="button" key={v.key} className="chip border border-line hover:bg-ink/5" title={v.label} onClick={() => insert(v.key)}>{`{{${v.key}}}`}</button>)}</div></div>
            {ch === 'whatsapp' && <div className="grid sm:grid-cols-2 gap-3">
              <Field label="Approved template name / Content SID" hint="Meta template name, or Twilio Content SID (HX…). Variables are sent in order as {{1}}, {{2}}…"><input className="input" value={draft.provider_template ?? ''} onChange={(e) => put({ provider_template: e.target.value })} placeholder="learning_reminder" /></Field>
              <Field label="Template language"><input className="input" value={draft.language} onChange={(e) => put({ language: e.target.value })} placeholder="en" /></Field></div>}
            {bad.length > 0 && <p className="text-sm text-danger flex items-center gap-1"><AlertTriangle className="h-4 w-4" />Unknown variable{bad.length > 1 ? 's' : ''}: {bad.map((b) => `{{${b}}}`).join(', ')}</p>}
            <div className="flex flex-wrap gap-2 pt-2 border-t border-line">
              <button className="btn-outline" onClick={save} disabled={busy || !dirty}>{busy ? <Spinner /> : <Save className="h-4 w-4" />}Save draft</button>
              {canPublish && <button className="btn-ghost" onClick={publishNow} disabled={busy}><Upload className="h-4 w-4" />Publish now (skip review)</button>}
              <button className="btn-ghost" onClick={() => setTest(true)} disabled={!connectors[ch]}><Send className="h-4 w-4" />Send a test</button>
            </div>
          </fieldset>
          <div className="card p-5 h-fit space-y-2"><p className="eyebrow">Preview with sample data</p>
            {ch === 'email' && <div className="border border-line rounded-brand overflow-hidden text-sm"><div className="bg-primary text-primary-fg px-4 py-2 text-[11px] tracking-[.18em] uppercase">{productName}</div>
              <div className="p-4"><p className="font-medium mb-2">{rendered.subject}</p><p className="whitespace-pre-line text-ink/80">{rendered.body}</p></div></div>}
            {(ch === 'sms' || ch === 'whatsapp') && <div className={cn('rounded-2xl p-4', ch === 'whatsapp' ? 'bg-[#E5DDD5]' : 'bg-ink/5')}>
              <div className={cn('rounded-2xl px-3 py-2 text-sm whitespace-pre-line max-w-[90%] shadow-sm', ch === 'whatsapp' ? 'bg-[#DCF8C6] text-[#111]' : 'bg-surface')}>{rendered.body}</div></div>}
            {ch === 'push' && <div className="rounded-2xl bg-ink/90 text-white p-3 text-sm flex gap-3"><Bell className="h-5 w-5 shrink-0" /><div><p className="font-medium">{rendered.subject}</p><p className="opacity-80">{rendered.body}</p></div></div>}
            {(existing as T | undefined)?.published_body && <p className="text-xs text-success flex items-center gap-1"><CheckCircle2 className="h-3.5 w-3.5" />An approved version is live{dirty || (existing as T).status !== 'published' ? ' and keeps sending until this draft is approved' : ''}.</p>}
          </div>
        </div>
      </div>
      <Modal open={test} onClose={() => setTest(false)} title="Send a test" size="sm" footer={<button className="btn-primary" disabled={!to || busy} onClick={sendTest}>{busy ? <Spinner /> : <Send className="h-4 w-4" />}Send</button>}>
        <Field label={ch === 'email' ? 'Email address' : ch === 'push' ? 'Device token' : 'Mobile number (E.164, e.g. +9198XXXXXXXX)'}><input className="input" value={to} onChange={(e) => setTo(e.target.value)} /></Field>
        <p className="text-xs text-muted mt-2">Uses the sample data shown in the preview and your current (unsaved) wording.</p>
      </Modal>
    </div>
  );
}
