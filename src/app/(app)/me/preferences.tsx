'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabaseBrowser } from '@/lib/supabase/client';
import { Switch, toast } from '@/components/ui';
import type { Profile } from '@/lib/types';
import { toE164 } from '@/lib/notifications/templates';

const KINDS: [string, string, boolean][] = [
  ['assigned', 'New assignments', false], ['mandatory_reminder', 'Mandatory reminders (cannot be turned off)', true], ['challenge', 'Challenges', false],
  ['competition', 'Competitions', false], ['comment_reply', 'Replies to my comments', false], ['mention', 'Mentions', false], ['badge', 'Badges & levels', false], ['quiz_result', 'Results', false], ['certification', 'Certificates', false], ['team_overdue', 'Team overdue alerts', true],
];
type Pref = { kind: string; in_app: boolean; email: boolean; push: boolean; sms: boolean; whatsapp: boolean };

export function Preferences({ profile, prefs }: { profile: Pick<Profile, 'id' | 'preferences' | 'phone' | 'whatsapp_opt_in'>; prefs: Pref[] }) {
  const router = useRouter(); const sb = supabaseBrowser();
  const [p, setP] = useState(profile.preferences ?? {});
  const [np, setNp] = useState<Record<string, Pref>>(Object.fromEntries(prefs.map((x) => [x.kind, x])));
  async function setPref(k: keyof Profile['preferences'], v: unknown) {
    const next = { ...p, [k]: v }; setP(next);
    const { error } = await sb.from('profiles').update({ preferences: next }).eq('id', profile.id);
    if (error) toast.error(error.message); else router.refresh();
  }
  const [phone, setPhone] = useState(profile.phone ?? ''); const [wa, setWa] = useState(!!profile.whatsapp_opt_in);
  async function saveContact(next: { phone?: string; whatsapp_opt_in?: boolean }) {
    const ph = next.phone ?? phone;
    if (ph && !toE164(ph)) return toast.error('Enter a mobile number like +91 98123 45678');
    const { error } = await sb.from('profiles').update({ phone: ph ? toE164(ph) : null, whatsapp_opt_in: next.whatsapp_opt_in ?? wa }).eq('id', profile.id);
    if (error) toast.error(error.message); else toast.success('Contact preferences saved');
  }
  async function setChannel(kind: string, ch: 'email' | 'push' | 'in_app' | 'sms' | 'whatsapp', v: boolean) {
    const row: Pref & { user_id: string } = { ...{ kind, in_app: true, email: true, push: true, sms: true, whatsapp: true }, ...(np[kind] ?? {}), [ch]: v, user_id: profile.id };
    setNp((x) => ({ ...x, [kind]: row }));
    const { error } = await sb.from('notification_prefs').upsert(row); if (error) toast.error(error.message);
  }
  return (
    <section id="preferences" className="grid grid-cols-1 lg:grid-cols-2 gap-6 scroll-mt-20">
      <div className="card p-5 space-y-4 min-w-0">
        <h2 className="text-lg caps">Experience</h2>
        <Switch checked={p.celebrations !== false} onChange={(v) => setPref('celebrations', v)} label="Celebrations (confetti, level-ups)" />
        <Switch checked={!!p.sound} onChange={(v) => setPref('sound', v)} label="Sound effects" />
        <div className="border-t border-line pt-4 space-y-3"><h3 className="text-sm font-medium">Mobile number for SMS and WhatsApp</h3>
          <div className="flex gap-2"><input className="input min-w-0 flex-1" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+91 98123 45678" aria-label="Mobile number" /><button className="btn-outline shrink-0" onClick={() => saveContact({ phone })}>Save</button></div>
          <Switch checked={wa} onChange={(v) => { setWa(v); saveContact({ whatsapp_opt_in: v }); }} label="I agree to receive learning updates on WhatsApp" /></div>
        <Switch checked={!!p.haptics} onChange={(v) => setPref('haptics', v)} label="Haptics on mobile" />
        <Switch checked={!!p.reduce_motion} onChange={(v) => setPref('reduce_motion', v)} label="Reduce motion" />
        <div><span className="label">Theme</span><div className="flex flex-wrap gap-2">{(['system', 'light', 'dark'] as const).map((t) => <button key={t} className={p.theme === t || (!p.theme && t === 'system') ? 'btn-primary btn-sm' : 'btn-outline btn-sm'} onClick={() => setPref('theme', t)}>{t}</button>)}</div></div>
      </div>
      <div className="card p-5 min-w-0">
        <h2 className="text-lg caps mb-3">Notifications</h2>
        {/* Phones: one block per message type with the four channels in a row. Larger screens: the table. */}
        <ul className="sm:hidden divide-y divide-line">
          {KINDS.map(([k, l, locked]) => (
            <li key={k} className="py-3">
              <p className="text-sm mb-2">{l}</p>
              <div className="grid grid-cols-4 gap-2">
                {([['email', 'Email'], ['push', 'Push'], ['sms', 'SMS'], ['whatsapp', 'WhatsApp']] as const).map(([ch, name]) => {
                  const wh = ch === 'whatsapp';
                  return (
                    <div key={ch} className="flex flex-col items-start gap-1.5 min-w-0">
                      <span className="text-[11px] text-muted">{name}</span>
                      <Switch disabled={locked || (wh && !wa)} checked={wh ? wa && (np[k]?.whatsapp ?? true) : (np[k]?.[ch] ?? true)} onChange={(v) => setChannel(k, ch, v)} />
                    </div>
                  );
                })}
              </div>
            </li>))}
        </ul>
        <div className="hidden sm:block overflow-x-auto"><table className="tbl"><thead><tr><th>Type</th><th>Email</th><th>Push</th><th>SMS</th><th>WhatsApp</th></tr></thead><tbody>
          {KINDS.map(([k, l, locked]) => (
            <tr key={k}><td className="text-sm">{l}</td>
              <td><Switch disabled={locked} checked={np[k]?.email ?? true} onChange={(v) => setChannel(k, 'email', v)} /></td>
              <td><Switch disabled={locked} checked={np[k]?.push ?? true} onChange={(v) => setChannel(k, 'push', v)} /></td>
              <td><Switch disabled={locked} checked={np[k]?.sms ?? true} onChange={(v) => setChannel(k, 'sms', v)} /></td>
              <td><Switch disabled={locked || !wa} checked={wa && (np[k]?.whatsapp ?? true)} onChange={(v) => setChannel(k, 'whatsapp', v)} /></td></tr>))}
        </tbody></table></div>
        <p className="text-xs text-muted mt-3">Which channels are used for each message is set by your organisation. SMS and WhatsApp need a mobile number; WhatsApp also needs your consent.</p>
      </div>
    </section>
  );
}
